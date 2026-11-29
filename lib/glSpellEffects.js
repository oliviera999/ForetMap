'use strict';

/**
 * Grimoire v2 « Tenir à deux » — schéma des effets automatiques (`gl_spells.effet_auto_json`)
 * et table de repli `TENIR_SPELL_EFFECTS` (code → objet) appliquée par le chargeur quand le
 * fichier ne porte pas d'objet (le fichier gagne s'il en porte un).
 *
 * Les objets suivent la forme du fichier livré (`data/gl/tenir/sorts.json`) : discriminant
 * `type` (alias `kind` accepté), vocabulaire :
 *   move_delta, reroll, mascotte_danse (farce), heritage, reveler_zone (lanterne),
 *   apercu_cases (boussole), move_delta_cible (bourrasque), fouilles_bonus (grand regard),
 *   reparer_zone (nommer, prof), ignorer_prochaine_case_souffle (sentier), abri,
 *   rejoindre_case_lanceur (relais), cordee, lumiere, file_prof, lettre, mentorat.
 *
 * L'exécution (`applySpellEffectTx`) vit dans `lib/glSpellEffectsApply.js` (étape 4) pour
 * garder ce module pur (chargeur, tests de contenu, CRUD).
 */

const EFFECT_TYPES = Object.freeze([
  'move_delta',
  'reroll',
  'mascotte_danse',
  'heritage',
  'reveler_zone',
  'apercu_cases',
  'move_delta_cible',
  'fouilles_bonus',
  'reparer_zone',
  'ignorer_prochaine_case_souffle',
  'abri',
  'rejoindre_case_lanceur',
  'cordee',
  'lumiere',
  'file_prof',
  // Ensemble unifié (M23) : payés une fois, jamais remboursés (`lib/glLettreMentorat.js`).
  'lettre',
  'mentorat',
]);

/** Alias historiques du prompt (`kind`) → types du fichier. */
const KIND_ALIASES = Object.freeze({
  farce: 'mascotte_danse',
  lanterne: 'reveler_zone',
  boussole: 'apercu_cases',
  move_other: 'move_delta_cible',
  fouille_bonus_all: 'fouilles_bonus',
  nommer: 'reparer_zone',
  sentier: 'ignorer_prochaine_case_souffle',
  relais: 'rejoindre_case_lanceur',
});

function effectType(effect) {
  const raw = String(effect?.type ?? effect?.kind ?? '').trim();
  return KIND_ALIASES[raw] || raw;
}

function isInt(v) {
  return Number.isInteger(Number(v));
}

/** Message d'erreur, ou `null` si l'effet est conforme. */
function validateSpellEffect(effect) {
  if (!effect || typeof effect !== 'object' || Array.isArray(effect)) return 'objet attendu';
  const type = effectType(effect);
  if (!EFFECT_TYPES.includes(type)) return `type inconnu : ${type || '(vide)'}`;
  switch (type) {
    case 'move_delta':
      if (!Array.isArray(effect.choix) || !effect.choix.length || !effect.choix.every(isInt)) {
        return 'move_delta : choix[] d’entiers attendu';
      }
      return null;
    case 'move_delta_cible':
      if (!isInt(effect.delta) || Number(effect.delta) === 0)
        return 'move_delta_cible : delta entier non nul';
      return null;
    case 'mascotte_danse':
      if (effect.duree_s != null && !(Number(effect.duree_s) > 0))
        return 'mascotte_danse : duree_s > 0';
      return null;
    case 'heritage':
      if (!isInt(effect.montant) || Number(effect.montant) < 1) return 'heritage : montant ≥ 1';
      return null;
    case 'apercu_cases':
      if (!isInt(effect.n) || Number(effect.n) < 1) return 'apercu_cases : n ≥ 1';
      return null;
    case 'fouilles_bonus':
      if (!isInt(effect.delta) || Number(effect.delta) < 1) return 'fouilles_bonus : delta ≥ 1';
      return null;
    case 'reparer_zone':
      if (effect.bonus && !isInt(effect.bonus.montant))
        return 'reparer_zone : bonus.montant entier';
      return null;
    case 'cordee':
      // Cordée offerte (lot 2) : `paye: 'lanceuse'` — la lanceuse paie seule. L'ancienne forme
      // (`repartition` entre les deux peuples, avec `ressource: 'pacte'`) reste lisible.
      if (effect.paye === 'lanceuse') return null;
      if (!effect.repartition || typeof effect.repartition !== 'object')
        return 'cordee : paye « lanceuse » ou repartition attendue';
      return null;
    case 'lumiere':
      if (!Array.isArray(effect.options) || !effect.options.length)
        return 'lumiere : options[] attendues';
      return null;
    case 'lettre':
      if (
        effect.amorces != null &&
        !(
          Array.isArray(effect.amorces) &&
          effect.amorces.every(
            (a) => a && String(a.code || '').trim() && String(a.texte || '').trim(),
          )
        )
      ) {
        return 'lettre : amorces[] de { code, titre, texte } attendues';
      }
      return null;
    case 'mentorat':
      if (effect.consigne != null && !String(effect.consigne).trim())
        return 'mentorat : consigne vide';
      return null;
    default:
      return null;
  }
}

/** Repli par code quand `sorts.json` laisse `effet_auto_json` à `null` pour un sort `auto`. */
const TENIR_SPELL_EFFECTS = Object.freeze({
  // `appliquer_case` est arbitré par le réglage `tenir_progression_applique_case` (C1).
  SL002: { type: 'move_delta', choix: [-1, 1], appliquer_case: false },
  SL005: { type: 'reroll', annule_precedent: true },
  SL036: { type: 'mascotte_danse', duree_s: 10 },
  SL033: {
    type: 'heritage',
    montant: 2,
    ressource: 'choix',
    application: 'ouverture_chapitre_suivant',
  },
  SL037: {
    type: 'reveler_zone',
    selection: 'plus_proche_du_pion',
    etats_source: ['endormie'],
    etat_cible: 'revelee',
  },
  SL038: { type: 'apercu_cases', n: 6 },
  SL039: {
    type: 'move_delta_cible',
    delta: 3,
    appliquer_case: false,
    consomme_tour: false,
    compte_aide: true,
  },
  SL040: { type: 'fouilles_bonus', delta: 1, portee: 'toutes_equipes', duree: 'tour' },
  SL041: {
    type: 'reparer_zone',
    validation: 'prof',
    vivants_a_nommer: 3,
  },
  SL042: { type: 'ignorer_prochaine_case_souffle' },
  SL043: {
    type: 'abri',
    garde_fouilles: true,
    pas_de_palissement: true,
    duree: 'tour',
    compte_aide: true,
  },
  SL044: {
    type: 'rejoindre_case_lanceur',
    cible: 'equipe_derniere',
    appliquer_case: false,
    compte_aide: true,
  },
  // Cordée offerte (lot 2) : l'équipe lanceuse paie seule, dans la ressource de son peuple.
  // Ensemble unifié (M6, M16) : effet au prochain tour ; au plateau 4, la première est offerte.
  SL045: {
    type: 'cordee',
    paye: 'lanceuse',
    deplacement: 'meilleur_des_deux_jets',
    immunite_voile: true,
    compte_aide: true,
    prochain_tour: true,
    offerte_plateau_4: true,
  },
  SL050: {
    type: 'lumiere',
    options: [{ code: 'voile_recul', delta: -5 }, { code: 'sort_classe_libre' }],
    reglage: 'tenir_lumiere',
  },
  // Ensemble unifié (M23) : les textes (amorces, consigne, retours) viennent de `sorts.json`.
  SL027: { type: 'mentorat' },
  SL048: { type: 'lettre' },
});

/** Sorts dont le lancement compte comme « aide » (honneur Passeurs). */
const AIDE_SPELL_CODES = Object.freeze(['SL039', 'SL043', 'SL044', 'SL045']);

function parseEffect(raw) {
  if (raw == null || raw === '') return null;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(String(raw));
  } catch (_) {
    return null;
  }
}

/**
 * Part publique d'un effet, servie aux écrans de lancement : le type et, pour un déplacement au
 * choix, les valeurs proposées. Le reste de `effet_auto_json` (critère du Mentorat, relecture de
 * la Lettre…) ne quitte pas le serveur. L'assistant demande ses réglages d'après ce type, et non
 * plus d'après le code du sort : un sort créé de toute pièce sur un type connu se lance tel quel.
 * @param {object|null} effect
 * @returns {{ type: string, choix?: number[] } | null}
 */
function effetPublic(effect) {
  if (!effect || typeof effect !== 'object') return null;
  const type = effectType(effect);
  if (!type) return null;
  const out = { type };
  if (type === 'move_delta') {
    const choix = Array.isArray(effect.choix) ? effect.choix.map(Number).filter(isInt) : [];
    out.choix = choix.length ? choix : [-1, 1];
  }
  return out;
}

/**
 * Effet d'une ligne `gl_spells` (colonne `effet_auto_json`, sinon table de repli par code).
 * @param {{ spell_code?: string, spellCode?: string, effet_auto_json?: *, effetAutoJson?: * }} row
 */
function effetDeLigne(row) {
  const fromRow = parseEffect(row?.effetAutoJson ?? row?.effet_auto_json);
  if (fromRow) return fromRow;
  return TENIR_SPELL_EFFECTS[String(row?.spellCode || row?.spell_code || '')] || null;
}

/** Le lancement compte comme « aide » (honneur Passeurs) : liste historique ou `compte_aide`. */
function compteAide(spellCode, effect) {
  return AIDE_SPELL_CODES.includes(String(spellCode)) || effect?.compte_aide === true;
}

module.exports = {
  EFFECT_TYPES,
  KIND_ALIASES,
  TENIR_SPELL_EFFECTS,
  AIDE_SPELL_CODES,
  effectType,
  validateSpellEffect,
  parseEffect,
  effetPublic,
  effetDeLigne,
  compteAide,
};
