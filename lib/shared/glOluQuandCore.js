/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */
/* Source : src/shared/glOluQuandCore.js — régénérer avec `npm run sync:shared-cores`. */
'use strict';

/**
 * Olu dit la phrase qui correspond à ce qui s'est passé — noyau PUR partagé serveur / client
 * (miroir CJS `lib/shared/glOluQuandCore.js`, régénéré par `npm run sync:shared-cores`).
 *
 * Plan « le tour au tableau » (14/12/2026), lot L1 ; audit `docs/AUDIT_GL_TABLEAU_TABLETTE_2026-12-14.md`
 * § 5.5 : une ligne d'Olu se tirait au hasard dans son moment, sans regarder l'évènement (une
 * fouille froide pouvait dire « Chaud ! », une mauvaise réponse « Juste ! »). Une ligne du
 * catalogue `data/gl/tenir/olu-lignes.json` peut désormais porter un `quand` : les conditions,
 * toutes à tenir, sous lesquelles elle se dit.
 *
 * - `evenement` : type de l'évènement (`evt.eventType`), une valeur ou une liste ;
 * - `verdict` : verdict d'une fouille ou d'une sonde (`payload.verdict`) ;
 * - `correct` : réponse juste ou non (`payload.correct`) ;
 * - `faces` : faces des dés, ordre indifférent (`payload.faces`) ;
 * - `des` : nombre de dés lancés (`payload.faces.length`) ;
 * - `pourUneAutre` : les dés lancés pour une autre équipe (`payload.beneficiaryTeamId`) ;
 * - `sort` : code du sort (`payload.spellCode`) ;
 * - `raison` : raison d'un recul du voile (`payload.reason`) ;
 * - `via` : ce qui a produit l'évènement (`payload.via`, ex. `fouille` ou `lanterne` pour une page
 *   révélée) ;
 * - `sansEffet` : l'équipe est posée sur la case sans qu'elle se joue (`payload.sansEffet === true`,
 *   évènement `marker_arrival` : Progression, Bourrasque, Relais, vent de la caravane).
 */

/** Les clés d'un `quand` (liste figée ; toute autre clé est refusée à l'import). */
const QUAND_CLES = Object.freeze([
  'evenement',
  'verdict',
  'correct',
  'faces',
  'des',
  'pourUneAutre',
  'sort',
  'raison',
  'via',
  'sansEffet',
]);

/** Verdicts qu'un `quand` peut viser (fouille : les cinq ; sonde : froid, tiède, chaud). */
const QUAND_VERDICTS = Object.freeze(['froid', 'tiede', 'chaud', 'zone', 'deja_trouvee']);

/**
 * Clés d'un moment rare : un double, des dés prêtés à une autre équipe. Une ligne qui en porte une
 * passe devant les lignes ordinaires du moment quand l'évènement la vérifie.
 */
const QUAND_CLES_RARES = Object.freeze(['faces', 'pourUneAutre']);

/**
 * Moments où une ligne sans `quand` pourrait contredire l'évènement : toute ligne active de ces
 * moments porte un `quand` (test de contenu `tests/content/gl-olu-lignes-quand.test.js`), et
 * l'écran n'y dit aucune phrase de repli — sans ligne qui convienne, Olu se tait.
 */
const MOMENTS_A_QUAND = Object.freeze([
  'jet',
  'question',
  'fouille',
  'tenir',
  'voile',
  'sort',
  'sonde',
]);

const NB_DES_MAX = 3;

function estObjet(v) {
  return v != null && typeof v === 'object' && !Array.isArray(v);
}

/** `quand` absent ou sans clé : la ligne vaut pour tout évènement de son moment. */
function quandVide(quand) {
  return quand == null || (estObjet(quand) && Object.keys(quand).length === 0);
}

function parmi(attendu, valeur) {
  if (valeur == null) return false;
  const liste = Array.isArray(attendu) ? attendu : [attendu];
  return liste.map(String).includes(String(valeur));
}

function memesFaces(attendues, faces) {
  if (!Array.isArray(attendues) || !Array.isArray(faces)) return false;
  if (attendues.length !== faces.length) return false;
  const a = attendues.map(Number).sort((x, y) => x - y);
  const b = faces.map(Number).sort((x, y) => x - y);
  return a.every((v, i) => v === b[i]);
}

/**
 * La ligne convient-elle à l'évènement ? `null` ou `{}` : oui. Sinon toutes les clés doivent
 * tenir ; une clé inconnue (ou un `quand` mal formé) : non, par prudence.
 * @param {object|null} quand
 * @param {{ eventType?: string, teamId?: number|null, payload?: object }|null} evt
 * @returns {boolean}
 */
function ligneConvient(quand, evt) {
  if (quandVide(quand)) return true;
  if (!estObjet(quand) || !evt) return false;
  const p = estObjet(evt.payload) ? evt.payload : {};
  for (const [cle, attendu] of Object.entries(quand)) {
    switch (cle) {
      case 'evenement':
        if (!parmi(attendu, evt.eventType)) return false;
        break;
      case 'verdict':
        if (!parmi(attendu, p.verdict)) return false;
        break;
      case 'correct':
        if (p.correct == null || Boolean(p.correct) !== attendu) return false;
        break;
      case 'faces':
        if (!memesFaces(attendu, p.faces)) return false;
        break;
      case 'des':
        if (!Array.isArray(p.faces) || p.faces.length !== Number(attendu)) return false;
        break;
      case 'pourUneAutre': {
        const autre =
          p.beneficiaryTeamId != null && Number(p.beneficiaryTeamId) !== Number(evt.teamId);
        if (autre !== attendu) return false;
        break;
      }
      case 'sort':
        if (!parmi(attendu, p.spellCode)) return false;
        break;
      case 'raison':
        if (!parmi(attendu, p.reason)) return false;
        break;
      case 'via':
        if (!parmi(attendu, p.via)) return false;
        break;
      case 'sansEffet':
        if ((p.sansEffet === true) !== attendu) return false;
        break;
      default:
        return false;
    }
  }
  return true;
}

function chaineOuListe(v) {
  if (typeof v === 'string') return v.trim() !== '';
  return (
    Array.isArray(v) && v.length > 0 && v.every((x) => typeof x === 'string' && x.trim() !== '')
  );
}

/**
 * Valide un `quand` lu dans le catalogue (pur, utilisé par `importOluLignes`).
 * @returns {{ quand: object|null, erreurs: string[] }} `quand` : `null` si absent, vide ou refusé
 */
function validerQuand(raw) {
  if (raw == null) return { quand: null, erreurs: [] };
  if (!estObjet(raw)) return { quand: null, erreurs: ['quand attend un objet'] };
  const erreurs = [];
  for (const [cle, v] of Object.entries(raw)) {
    switch (cle) {
      case 'evenement':
      case 'sort':
      case 'raison':
      case 'via':
        if (!chaineOuListe(v)) erreurs.push(`quand.${cle} attend un texte ou une liste de textes`);
        break;
      case 'verdict':
        if (!chaineOuListe(v) || ![].concat(v).every((x) => QUAND_VERDICTS.includes(x))) {
          erreurs.push(`quand.verdict parmi ${QUAND_VERDICTS.join(', ')}`);
        }
        break;
      case 'correct':
      case 'pourUneAutre':
      case 'sansEffet':
        if (typeof v !== 'boolean') erreurs.push(`quand.${cle} attend true ou false`);
        break;
      case 'faces':
        if (
          !Array.isArray(v) ||
          !v.length ||
          v.length > NB_DES_MAX ||
          !v.every((x) => Number.isInteger(x) && x >= 1 && x <= 6)
        ) {
          erreurs.push(`quand.faces attend une liste de 1 à ${NB_DES_MAX} faces de 1 à 6`);
        }
        break;
      case 'des':
        if (!Number.isInteger(v) || v < 1 || v > NB_DES_MAX) {
          erreurs.push(`quand.des attend un entier de 1 à ${NB_DES_MAX}`);
        }
        break;
      default:
        erreurs.push(`quand : clé inconnue « ${cle} » (clés permises : ${QUAND_CLES.join(', ')})`);
    }
  }
  if (erreurs.length) return { quand: null, erreurs };
  return { quand: Object.keys(raw).length ? { ...raw } : null, erreurs: [] };
}

/**
 * Précision d'une ligne : 0 sans `quand`, 1 avec un `quand`, 2 si le `quand` vise un moment rare
 * (`QUAND_CLES_RARES`). Une ligne précise passe avant une générique.
 */
function precisionQuand(quand) {
  if (quandVide(quand) || !estObjet(quand)) return 0;
  return QUAND_CLES_RARES.some((c) => Object.prototype.hasOwnProperty.call(quand, c)) ? 2 : 1;
}

/** Parmi des lignes qui conviennent, celles de la plus grande précision (ordre conservé). */
function lignesLesPlusPrecises(lignes) {
  const liste = Array.isArray(lignes) ? lignes : [];
  if (!liste.length) return [];
  const max = Math.max(...liste.map((l) => precisionQuand(l?.quand)));
  return liste.filter((l) => precisionQuand(l?.quand) === max);
}

module.exports = {
  QUAND_CLES,
  QUAND_VERDICTS,
  QUAND_CLES_RARES,
  MOMENTS_A_QUAND,
  quandVide,
  ligneConvient,
  validerQuand,
  precisionQuand,
  lignesLesPlusPrecises,
};
