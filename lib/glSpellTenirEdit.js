'use strict';

/**
 * Grimoire v2 « Tenir à deux » — réglage d'un sort depuis l'interface (Contenus → Sortilèges).
 *
 * Un sort v2 (`gl_spells.tenir_v2 = 1`) se réglait seulement par `data/gl/tenir/sorts.json`.
 * Ce module valide un réglage envoyé par l'interface avec **les mêmes règles que le chargeur**
 * (`validateSpellEntry` de `lib/glTenirImport.js` : vocabulaire, schéma de l'effet automatique,
 * chaînes interdites et termes secrets), dérive les colonnes historiques comme lui, écrit la
 * ligne et pose `modifie_interface_at` : la synchronisation du fichier ne réécrit plus ce sort
 * tant que la marque reste (cf. migration 392, `importSorts`).
 *
 * Le chapitre d'ouverture n'est pas réglé ici : il se règle dans l'écran Chapitres (grimoire).
 */

const {
  SPELL_VOCAB,
  validateSpellEntry,
  loadSecretTerms,
  checkVisible,
  spellCategoryFor,
} = require('./glTenirImport');
const { effectType, TENIR_SPELL_EFFECTS } = require('./glSpellEffects');

/** Champs acceptés par `PUT /api/gl/admin/spells/:code/tenir`. */
const TENIR_EDIT_FIELDS = Object.freeze([
  'nom',
  'emoji',
  'cible',
  'effet_court',
  'famille',
  'peuple',
  'cout',
  'fenetre',
  'limite',
  'execution',
  'effet_auto_json',
  'statut',
]);

const STATUTS = Object.freeze(['officiel', 'propose']);

function trimOrNull(value, max) {
  if (value == null) return null;
  const s = String(value).trim();
  if (!s) return null;
  return max ? s.slice(0, max) : s;
}

function parseJsonField(value, label, errors) {
  if (value == null || value === '') return null;
  if (typeof value === 'object') return value;
  try {
    return JSON.parse(String(value));
  } catch (_) {
    errors.push(`${label} : JSON illisible`);
    return undefined;
  }
}

function parseSpellRowJson(text) {
  if (text == null || text === '') return null;
  try {
    return JSON.parse(String(text));
  } catch (_) {
    return null;
  }
}

/**
 * Fiche d'un sort v2 vue par l'éditeur : colonnes de jeu, JSON décodés, marque d'édition.
 * @param {object} row ligne `gl_spells`
 */
function tenirSpellToDto(row) {
  if (!row) return null;
  return {
    spell_code: row.spell_code,
    category_slug: row.category_slug ?? null,
    nom: row.nom,
    emoji: row.emoji ?? null,
    cible: row.cible ?? null,
    effet_court: row.effet_court ?? null,
    famille: row.famille ?? null,
    peuple: row.peuple ?? 'any',
    cout: row.cout == null ? null : Number(row.cout),
    ressource: row.ressource ?? null,
    fenetre: row.fenetre ?? null,
    limite: parseSpellRowJson(row.limite_json),
    execution: row.execution ?? 'prof',
    effet_auto_json: parseSpellRowJson(row.effet_auto_json),
    statut: row.statut,
    modifie_interface_at: row.modifie_interface_at ?? null,
  };
}

/**
 * Garde-fous de « Tenir à deux » que le schéma des effets ne porte pas, ajoutés pour un réglage
 * fait depuis l'interface (le fichier, lui, passe par la relecture du dépôt) :
 * - aucun sort ne crée de ressource : un héritage ne reverse pas plus que le coût payé ;
 * - aucune attaque : un déplacement d'une autre équipe ne la fait qu'avancer.
 */
function checkGardeFousEffet(effet, entry, errors) {
  if (!effet) return;
  const where = `sort ${entry.code}`;
  const type = effectType(effet);
  if (type === 'heritage' && Number(effet.montant) > Number(entry.cout)) {
    errors.push(
      `${where} : un héritage ne reverse pas plus que le coût du sort (aucune ressource créée)`,
    );
  }
  if (type === 'move_delta_cible' && !(Number(effet.delta) >= 1)) {
    errors.push(`${where} : déplacer une autre équipe se fait vers l'avant (delta ≥ 1)`);
  }
}

/**
 * Construit et valide le réglage d'un sort v2 à partir du corps reçu et de la ligne actuelle.
 * Un champ absent du corps garde sa valeur en base.
 *
 * @param {object} body corps de la requête
 * @param {object} current ligne `gl_spells` actuelle (tenir_v2 = 1)
 * @param {string[]} secretTerms termes secrets du glossaire (`loadSecretTerms`)
 * @returns {{ errors: string[], row: object|null, entry: object }}
 */
function buildTenirSpellUpdate(body, current, secretTerms = []) {
  const errors = [];
  const src = body && typeof body === 'object' ? body : {};
  const has = (k) => Object.prototype.hasOwnProperty.call(src, k);
  const unknown = Object.keys(src).filter((k) => !TENIR_EDIT_FIELDS.includes(k));
  if (unknown.length) errors.push(`champ(s) non réglable(s) ici : ${unknown.join(', ')}`);

  const limite = has('limite')
    ? parseJsonField(src.limite, 'limite', errors)
    : parseSpellRowJson(current.limite_json);
  const effet = has('effet_auto_json')
    ? parseJsonField(src.effet_auto_json, 'effet automatique', errors)
    : parseSpellRowJson(current.effet_auto_json);
  const statut = has('statut') ? String(src.statut || '').trim() : String(current.statut || '');
  if (!STATUTS.includes(statut)) errors.push('statut : officiel ou propose attendu');

  // Ressource : non réglable (une seule monnaie). Une valeur d'avant la conversion se lit gemmes.
  const ressource = SPELL_VOCAB.ressource.includes(String(current.ressource))
    ? String(current.ressource)
    : 'gemmes';
  const coutRaw = has('cout') ? src.cout : current.cout;
  const entry = {
    code: String(current.spell_code),
    nom: has('nom') ? trimOrNull(src.nom, 255) : current.nom,
    famille: has('famille') ? String(src.famille || '') : current.famille,
    peuple: has('peuple') ? String(src.peuple || '') : current.peuple,
    ressource,
    cout: coutRaw === '' || coutRaw == null ? NaN : Number(coutRaw),
    fenetre: has('fenetre') ? String(src.fenetre || '') : current.fenetre,
    limite: limite === undefined ? null : limite,
    cible: has('cible') ? trimOrNull(src.cible, 120) : current.cible,
    execution: has('execution') ? String(src.execution || '') : current.execution,
    effet_court: has('effet_court') ? trimOrNull(src.effet_court) : current.effet_court,
    effet_auto_json: effet === undefined ? null : effet,
  };
  if (Number.isFinite(entry.cout) && entry.cout > 127) errors.push('coût : 127 au plus');
  const effetRetenu = validateSpellEntry(entry, errors, secretTerms, { avecOuverture: false });
  const emoji = has('emoji') ? trimOrNull(src.emoji, 32) : (current.emoji ?? null);
  checkVisible(errors, `sort ${entry.code}`, 'emoji', emoji, secretTerms);
  checkGardeFousEffet(effetRetenu, entry, errors);
  if (errors.length) return { errors, row: null, entry };

  const casterKind = ['gnome', 'unicorn'].includes(entry.peuple) ? entry.peuple : 'any';
  const row = {
    nom: entry.nom,
    emoji,
    cible: entry.cible,
    effet_court: entry.effet_court,
    famille: entry.famille,
    peuple: entry.peuple,
    cout: Number(entry.cout),
    fenetre: entry.fenetre,
    limite_json: entry.limite ? JSON.stringify(entry.limite) : null,
    execution: entry.execution,
    effet_auto_json: effetRetenu ? JSON.stringify(effetRetenu) : null,
    statut,
    // Colonnes historiques dérivées comme le chargeur (`importSorts`).
    cout_gemmes: ressource === 'gemmes' ? Number(entry.cout) : 0,
    cout_coeurs: 0,
    approval_mode: entry.execution === 'prof' ? 'mj_required' : 'auto',
    caster_kind: casterKind,
  };
  return { errors, row, entry };
}

const UPDATE_COLUMNS = Object.freeze([
  'nom',
  'emoji',
  'cible',
  'effet_court',
  'famille',
  'peuple',
  'cout',
  'fenetre',
  'limite_json',
  'execution',
  'effet_auto_json',
  'statut',
  'cout_gemmes',
  'cout_coeurs',
  'approval_mode',
  'caster_kind',
]);

/**
 * Valide puis écrit le réglage d'un sort v2 ; pose `modifie_interface_at`.
 * @param {object} db `{ queryOne, queryAll, execute }`
 * @param {string} code SL###
 * @param {object} body
 * @returns {Promise<{ status: number, error?: string, details?: string[], spell?: object }>}
 */
async function updateTenirSpell(db, code, body) {
  const current = await db.queryOne('SELECT * FROM gl_spells WHERE spell_code = ? LIMIT 1', [code]);
  if (!current) return { status: 404, error: 'Sort introuvable' };
  if (Number(current.tenir_v2) !== 1) {
    return { status: 409, error: 'Ce sort n’appartient pas au grimoire « Tenir à deux »' };
  }
  const secretTerms = await loadSecretTerms(db);
  const { errors, row } = buildTenirSpellUpdate(body, current, secretTerms);
  if (errors.length) {
    return { status: 400, error: 'Réglage du sort invalide', details: errors };
  }
  await db.execute(
    `UPDATE gl_spells SET ${UPDATE_COLUMNS.map((c) => `${c} = ?`).join(', ')},
            modifie_interface_at = NOW(), updated_at = NOW()
      WHERE spell_code = ?`,
    [...UPDATE_COLUMNS.map((c) => row[c]), code],
  );
  const saved = await db.queryOne('SELECT * FROM gl_spells WHERE spell_code = ? LIMIT 1', [code]);
  return { status: 200, spell: tenirSpellToDto(saved) };
}

/** Ligne de départ d'un sort créé depuis l'interface (complétée par le corps reçu). */
function nouvelleLigne(code) {
  return {
    spell_code: code,
    nom: null,
    emoji: null,
    famille: 'commun',
    peuple: 'any',
    cout: null,
    ressource: 'gemmes',
    fenetre: 'jeu',
    limite_json: null,
    cible: null,
    execution: 'prof',
    effet_court: null,
    effet_auto_json: null,
    statut: 'officiel',
  };
}

/**
 * Prochain code libre au format du grimoire (`SL` + 3 chiffres), après le plus grand en base (et
 * après `apres`, numéro déjà essayé), hors de la table de repli des effets et hors des codes de
 * `sorts.json` (audit du 01/12/2026, S22 : un code du fichier absent de la base serait écrasé à
 * la synchronisation suivante). `null` si la plage est épuisée.
 */
async function prochainCodeGrimoire(db, { apres = 0, codesFichier = null } = {}) {
  const rows = await db.queryAll("SELECT spell_code FROM gl_spells WHERE spell_code LIKE 'SL%'");
  // Lecture seule du fichier ; require tardif : `glTenirSync` charge `glTenirImport`.
  const duFichier = codesFichier || require('./glTenirSync').codesSortsDuFichier();
  let max = apres;
  for (const r of rows) {
    const m = String(r.spell_code || '').match(/^SL(\d{3})$/);
    if (m) max = Math.max(max, Number(m[1]));
  }
  for (let n = max + 1; n <= 999; n += 1) {
    const code = `SL${String(n).padStart(3, '0')}`;
    if (!TENIR_SPELL_EFFECTS[code] && !duFichier.has(code)) return code;
  }
  return null;
}

/**
 * Essais de création avant d'abandonner sur un doublon de code : un par création simultanée
 * plausible (plusieurs onglets d'administration ouverts), au-delà la 500 reste visible.
 */
const CREATION_ESSAIS = 5;

/**
 * Crée un sort du grimoire v2 de toute pièce, sur un type d'effet connu du moteur. Il n'existe
 * pas dans `sorts.json` : il naît marqué « modifié depuis l'interface », donc la synchronisation
 * ne le repasse pas en `propose` et garde ses rattachements aux chapitres. Il n'est lançable
 * qu'une fois rattaché à un chapitre (Contenus → Chapitres).
 * @returns {Promise<{ status: number, error?: string, details?: string[], spell?: object }>}
 */
async function createTenirSpell(db, body) {
  const secretTerms = await loadSecretTerms(db);
  let apres = 0;
  for (let essai = 1; ; essai += 1) {
    const code = await prochainCodeGrimoire(db, { apres });
    if (!code) return { status: 409, error: 'Plus aucun code SL### libre' };
    const { errors, row } = buildTenirSpellUpdate(body, nouvelleLigne(code), secretTerms);
    if (errors.length) return { status: 400, error: 'Réglage du sort invalide', details: errors };
    try {
      await insererSortCree(db, code, row);
    } catch (err) {
      // Deux créations simultanées lisent le même plus grand code (audit du 30/11/2026, S17) :
      // la seconde reprend au code suivant. Le numéro essayé sert de plancher, car la lecture
      // d'une transaction ouverte ne voit pas le sort que l'autre vient d'écrire.
      if (!estDoublonDeCode(err) || essai >= CREATION_ESSAIS) throw err;
      apres = Number(code.slice(2));
      continue;
    }
    const saved = await db.queryOne('SELECT * FROM gl_spells WHERE spell_code = ? LIMIT 1', [code]);
    return { status: 201, spell: tenirSpellToDto(saved) };
  }
}

/** Doublon sur l'index unique du code de sort (`uq_gl_spells_code`). */
function estDoublonDeCode(err) {
  if (err?.code !== 'ER_DUP_ENTRY' && Number(err?.errno) !== 1062) return false;
  return /uq_gl_spells_code/.test(String(err?.sqlMessage || err?.message || ''));
}

/** `INSERT` d'un sort créé depuis l'interface (ligne validée par `buildTenirSpellUpdate`). */
async function insererSortCree(db, code, row) {
  await db.execute(
    `INSERT INTO gl_spells
       (spell_code, category_slug, nom, emoji, cout_gemmes, cout_coeurs, cible, effet_court, statut,
        approval_mode, cast_scope, caster_kind, famille, peuple, cout, ressource, fenetre, limite_json,
        execution, effet_auto_json, tenir_v2, modifie_interface_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'any', ?, ?, ?, ?, 'gemmes', ?, ?, ?, ?, 1, NOW(), NOW(), NOW())`,
    [
      code,
      spellCategoryFor(row.famille),
      row.nom,
      row.emoji,
      row.cout_gemmes,
      row.cout_coeurs,
      row.cible,
      row.effet_court,
      row.statut,
      row.approval_mode,
      row.caster_kind,
      row.famille,
      row.peuple,
      row.cout,
      row.fenetre,
      row.limite_json,
      row.execution,
      row.effet_auto_json,
    ],
  );
}

/**
 * Entrée au format de `sorts.json` (sans `chapitre_ouverture` ni `nouveau`, qui vivent hors de
 * la ligne) : à recopier dans le fichier pour rendre le réglage durable dans le dépôt.
 */
function tenirSpellToFileEntry(row) {
  const dto = tenirSpellToDto(row);
  if (!dto) return null;
  return {
    code: dto.spell_code,
    nom: dto.nom,
    famille: dto.famille,
    peuple: dto.peuple,
    cout: dto.cout,
    ressource: dto.ressource || 'gemmes',
    fenetre: dto.fenetre,
    limite: dto.limite,
    cible: dto.cible,
    execution: dto.execution,
    effet_court: dto.effet_court,
    effet_auto_json: dto.effet_auto_json,
    ...(dto.statut === 'officiel' ? {} : { actif: false }),
  };
}

module.exports = {
  TENIR_EDIT_FIELDS,
  buildTenirSpellUpdate,
  updateTenirSpell,
  createTenirSpell,
  prochainCodeGrimoire,
  tenirSpellToDto,
  tenirSpellToFileEntry,
};
