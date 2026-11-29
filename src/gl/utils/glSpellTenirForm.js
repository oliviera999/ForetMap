// Logique pure de l'éditeur des sorts du grimoire v2 « Tenir à deux » (GLSpellTenirEditor).
// Vocabulaire repris de `data/gl/tenir/sorts.json` (clé `vocabulaire`) et de
// `lib/glTenirImport.js` (SPELL_VOCAB) ; la validation qui fait foi reste celle du serveur.

import { FENETRE_LABELS } from '../components/spell-cast/GLSpellCastEffectParams.jsx';

export { FENETRE_LABELS };

export const FAMILLE_LABELS = Object.freeze({
  commun: 'Commun',
  licornes: 'Licornes',
  gnomes: 'Gnomes',
  pacte: 'Pacte',
  travail: 'Travail (activité de classe)',
  seuil: 'Camp',
  classe: 'Classe',
});

export const PEUPLE_LABELS = Object.freeze({
  any: 'Gnomes et licornes',
  gnome: 'Gnomes uniquement',
  unicorn: 'Licornes uniquement',
  pacte: 'Pacte (deux peuples)',
  classe: 'Toute la classe',
});

export const EXECUTION_LABELS = Object.freeze({
  auto: 'Automatique (le jeu applique l’effet)',
  prof: 'Par le prof (file du prof)',
});

export const LIMITE_PAR_LABELS = Object.freeze({
  tour: 'tour',
  seance: 'séance',
  chapitre: 'chapitre',
  trimestre: 'trimestre',
  annee: 'année',
});

export const LIMITE_PORTEE_LABELS = Object.freeze({
  equipe: 'par équipe',
  partie: 'pour toute la partie',
  eleve: 'par élève',
});

export const STATUT_LABELS = Object.freeze({
  officiel: 'Actif (lançable en partie)',
  propose: 'Inactif (hors grimoire)',
});

/** Types d'effet automatique connus du moteur (`EFFECT_TYPES` de lib/glSpellEffects.js). */
export const EFFECT_TYPE_LABELS = Object.freeze({
  move_delta: 'Avancer ou reculer le pion',
  reroll: 'Relancer le dé',
  mascotte_danse: 'Faire danser la mascotte',
  heritage: 'Gemmes au chapitre suivant (héritage)',
  reveler_zone: 'Révéler une zone (lanterne)',
  apercu_cases: 'Voir les cases à venir (boussole)',
  move_delta_cible: 'Déplacer une autre équipe (bourrasque)',
  fouilles_bonus: 'Fouilles en plus',
  reparer_zone: 'Réparer une zone (validé par le prof)',
  ignorer_prochaine_case_souffle: 'Ignorer la prochaine case Souffle',
  abri: 'Abri',
  rejoindre_case_lanceur: 'Rejoindre la case de l’équipe lanceuse (relais)',
  cordee: 'Cordée',
  lumiere: 'Lumière (sort de classe)',
  file_prof: 'File du prof',
  lettre: 'Lettre',
  mentorat: 'Mentorat',
});

/** Modèle minimal valide par type (forme du fichier livré). */
export const EFFECT_TEMPLATES = Object.freeze({
  // Progression (décision du 29/11/2026) : le nombre de cases au choix, payé à la case, plafonné
  // par lancement (`max_cases`, 0 = sans plafond). L'ancienne forme `choix: [-1, 1]` reste lue.
  move_delta: {
    type: 'move_delta',
    pas_libre: true,
    cout_par_case: 2,
    max_cases: 6,
    appliquer_case: false,
  },
  reroll: { type: 'reroll', annule_precedent: true },
  mascotte_danse: { type: 'mascotte_danse', duree_s: 10 },
  heritage: {
    type: 'heritage',
    montant: 2,
    ressource: 'gemmes',
    application: 'ouverture_chapitre_suivant',
  },
  reveler_zone: {
    type: 'reveler_zone',
    selection: 'plus_proche_du_pion',
    etats_source: ['endormie'],
    etat_cible: 'revelee',
  },
  apercu_cases: { type: 'apercu_cases', n: 6 },
  move_delta_cible: {
    type: 'move_delta_cible',
    delta: 3,
    appliquer_case: false,
    consomme_tour: false,
    compte_aide: true,
  },
  fouilles_bonus: { type: 'fouilles_bonus', delta: 1, portee: 'toutes_equipes', duree: 'tour' },
  reparer_zone: { type: 'reparer_zone', validation: 'prof', vivants_a_nommer: 3 },
  ignorer_prochaine_case_souffle: { type: 'ignorer_prochaine_case_souffle' },
  abri: {
    type: 'abri',
    garde_fouilles: true,
    pas_de_palissement: true,
    duree: 'tour',
    compte_aide: true,
  },
  rejoindre_case_lanceur: {
    type: 'rejoindre_case_lanceur',
    cible: 'equipe_derniere',
    appliquer_case: false,
    compte_aide: true,
  },
  cordee: {
    type: 'cordee',
    paye: 'lanceuse',
    deplacement: 'meilleur_des_deux_jets',
    immunite_voile: true,
    compte_aide: true,
    prochain_tour: true,
    offerte_plateau_4: true,
  },
  lumiere: {
    type: 'lumiere',
    options: [{ code: 'voile_recul', delta: -5 }, { code: 'sort_classe_libre' }],
    reglage: 'tenir_lumiere',
  },
  file_prof: { type: 'file_prof' },
  lettre: { type: 'lettre', presentation: '', amorces: [] },
  mentorat: { type: 'mentorat', consigne: '' },
});

export const EMPTY_TENIR_FORM = Object.freeze({
  nom: '',
  emoji: '',
  cible: '',
  effet_court: '',
  famille: 'commun',
  peuple: 'any',
  cout: '0',
  fenetre: 'jeu',
  limiteActive: false,
  limite_n: '1',
  limite_par: 'tour',
  limite_portee: 'equipe',
  execution: 'prof',
  statut: 'officiel',
  effetActif: false,
  effetJson: '',
});

/** Type d'un effet (alias `kind` accepté, comme le serveur pour les types du fichier). */
export function effectTypeOf(effect) {
  if (!effect || typeof effect !== 'object') return '';
  return String(effect.type ?? effect.kind ?? '').trim();
}

export function prettyJson(value) {
  return value == null ? '' : JSON.stringify(value, null, 2);
}

/**
 * Fiche servie par `GET /api/gl/admin/spells/:code/tenir` → valeurs du formulaire (chaînes).
 * @param {object|null} spell
 */
export function tenirSpellToForm(spell) {
  if (!spell) return { ...EMPTY_TENIR_FORM };
  const limite = spell.limite && typeof spell.limite === 'object' ? spell.limite : null;
  return {
    nom: spell.nom ?? '',
    emoji: spell.emoji ?? '',
    cible: spell.cible ?? '',
    effet_court: spell.effet_court ?? '',
    famille: spell.famille || EMPTY_TENIR_FORM.famille,
    peuple: spell.peuple || EMPTY_TENIR_FORM.peuple,
    cout: spell.cout == null ? '0' : String(spell.cout),
    fenetre: spell.fenetre || EMPTY_TENIR_FORM.fenetre,
    limiteActive: Boolean(limite),
    limite_n: limite?.n != null ? String(limite.n) : '1',
    limite_par: limite?.par || 'tour',
    limite_portee: limite?.portee || 'equipe',
    execution: spell.execution || 'prof',
    statut: spell.statut === 'officiel' ? 'officiel' : 'propose',
    effetActif: spell.effet_auto_json != null,
    effetJson: prettyJson(spell.effet_auto_json),
  };
}

/**
 * Formulaire → corps de `PUT /api/gl/admin/spells/:code/tenir`.
 * Contrôles locaux seulement (JSON lisible, nombres) ; le serveur rejoue les règles du chargeur.
 * @returns {{ payload: object|null, errors: string[] }}
 */
export function tenirFormToPayload(form) {
  const errors = [];
  const cout = Number(form.cout);
  if (String(form.cout).trim() === '' || !Number.isInteger(cout) || cout < 0) {
    errors.push('Coût : un nombre entier positif ou nul est attendu.');
  }
  let limite = null;
  if (form.limiteActive) {
    const n = Number(form.limite_n);
    if (!Number.isInteger(n) || n < 1) errors.push('Limite : au moins 1 lancement.');
    limite = { par: form.limite_par, n, portee: form.limite_portee };
  }
  let effet = null;
  if (form.effetActif) {
    try {
      effet = JSON.parse(String(form.effetJson || ''));
    } catch (_) {
      errors.push('Effet automatique : le JSON est illisible.');
    }
    if (effet != null && (typeof effet !== 'object' || Array.isArray(effet))) {
      errors.push('Effet automatique : un objet { "type": … } est attendu.');
    }
  }
  if (errors.length) return { payload: null, errors };
  return {
    errors,
    payload: {
      nom: String(form.nom || '').trim(),
      emoji: String(form.emoji || '').trim(),
      cible: String(form.cible || '').trim(),
      effet_court: String(form.effet_court || '').trim(),
      famille: form.famille,
      peuple: form.peuple,
      cout,
      fenetre: form.fenetre,
      limite,
      execution: form.execution,
      statut: form.statut,
      effet_auto_json: effet,
    },
  };
}

/** Libellés des deux réglages d'un déplacement libre (`move_delta` avec `pas_libre`). */
export const PAS_LIBRE_LABELS = Object.freeze({
  cout_par_case: 'Prix d’une case (gemmes)',
  max_cases: 'Cases au plus par lancement (0 = sans plafond)',
});

/**
 * Effet d'un formulaire (`effetJson`) quand c'est un déplacement libre lisible, sinon `null` :
 * l'éditeur propose alors ses deux réglages en clair, à côté du JSON.
 */
export function pasLibreDuJson(effetJson) {
  try {
    const effet = JSON.parse(effetJson || 'null');
    return effet && effectTypeOf(effet) === 'move_delta' && effet.pas_libre === true ? effet : null;
  } catch (_) {
    return null;
  }
}

/** Réécrit un réglage entier d'un déplacement libre dans le JSON de l'effet. */
export function reglerPasLibre(effetJson, cle, valeur) {
  const effet = pasLibreDuJson(effetJson);
  const n = Number(valeur);
  if (!effet || !PAS_LIBRE_LABELS[cle] || String(valeur).trim() === '' || !Number.isInteger(n)) {
    return effetJson;
  }
  return prettyJson({ ...effet, [cle]: n });
}
