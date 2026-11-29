/* Fichier généré par scripts/sync-shared-cores.js — ne pas éditer. */
/* Source : src/shared/glSortMomentsCore.js — régénérer avec `npm run sync:shared-cores`. */
'use strict';

/**
 * « Tenir à deux », lot 2 — moments du tour où un sort se lance, dérivés de sa fenêtre
 * (`gl_spells.fenetre`). L'écran d'équipe range les sorts par moment ; un sort hors fenêtre
 * reste visible, grisé, avec le message de sa fenêtre. Noyau PUR partagé serveur / client
 * (miroir CJS `lib/shared/glSortMomentsCore.js`, `npm run sync:shared-cores`).
 *
 * Les rôles sont un conseil d'organisation de l'équipe, jamais un contrôle : le serveur ne les
 * lit pas.
 */

/**
 * Moments, dans l'ordre de l'écran (ensemble unifié, M6 : cinq moments ; l'écran d'équipe ne
 * montre que les sorts lançables et payables à cet instant).
 */
const SORT_MOMENTS = Object.freeze([
  Object.freeze({
    key: 'avant',
    label: 'Avant de lancer',
    fenetres: Object.freeze(['avant_jet']),
  }),
  Object.freeze({ key: 'apres', label: 'Après le jet', fenetres: Object.freeze(['apres_jet']) }),
  Object.freeze({
    key: 'pendant',
    label: 'Pendant le tour',
    fenetres: Object.freeze(['jeu', 'jeu_avant_fouille']),
  }),
  Object.freeze({
    key: 'activite',
    label: 'Pendant l’activité',
    fenetres: Object.freeze(['activite', 'fin_seance']),
  }),
  Object.freeze({
    key: 'fin_chapitre',
    label: 'Au camp ou en veillée',
    fenetres: Object.freeze(['seuil', 'seuil_veillee', 'trimestre_3']),
  }),
]);

/**
 * Clé du moment d'une fenêtre ; une fenêtre inconnue ou absente se range dans « Au camp ou en
 * veillée » (L2 : la fin de chapitre s'appelle le camp).
 */
function momentDeFenetre(fenetre) {
  const f = String(fenetre || '');
  return SORT_MOMENTS.find((m) => m.fenetres.includes(f))?.key || 'fin_chapitre';
}

/** Range des sorts (`{ fenetre }`) par moment, dans l'ordre de l'écran ; moments vides omis. */
function rangerSortsParMoment(sorts = []) {
  return SORT_MOMENTS.map((m) => ({
    key: m.key,
    label: m.label,
    sorts: sorts.filter((s) => momentDeFenetre(s?.fenetre) === m.key),
  })).filter((m) => m.sorts.length > 0);
}

/**
 * Les cinq rôles (ensemble unifié, M10) : conseillés, jamais bloquants. L'écran appelle le rôle,
 * n'importe quel membre peut agir — aucun contrôle serveur. Libellés à parité.
 *
 * Gestionnaire : lance les dés · Éclaireuse ou Éclaireur : fouille (montre où chercher) ·
 * Opératrice ou Opérateur : répond à la question de case, puis sonde · Secrétaire : lit et fait
 * tenir · Assistante ou Assistant : jette les sorts (à quatre, l'Assistante ou l'Assistant fait
 * aussi l'Opératrice ou l'Opérateur).
 *
 * Décision du 24/11/2026 : les deux gestes du tour se sont échangés (avant, l'Éclaireuse ou
 * l'Éclaireur répondait et l'Opératrice ou l'Opérateur fouillait). Seuls les libellés changent.
 */
const ROLES_TENIR = Object.freeze({
  lancer: 'Gestionnaire',
  repondre: 'Opératrice ou Opérateur',
  fouiller: 'Éclaireuse ou Éclaireur',
  lire: 'Secrétaire',
  jeter: 'Assistante ou Assistant',
});

/** À quel rôle de l'équipe revient chaque geste, en une phrase (un conseil, jamais un contrôle). */
const ROLES_EN_CONSEIL = Object.freeze({
  lancer: 'C’est le moment de la ou du Gestionnaire.',
  repondre: 'C’est le moment de l’Opératrice ou de l’Opérateur.',
  fouiller: 'C’est le moment de l’Éclaireuse ou de l’Éclaireur.',
  lire: 'C’est le moment de la ou du Secrétaire.',
  jeter: 'C’est le moment de l’Assistante ou de l’Assistant.',
  marche: 'C’est le moment de la ou du Gestionnaire.',
});

/**
 * Rôle appelé pour un geste ; à quatre, l'Assistante ou l'Assistant fait aussi l'Opératrice ou
 * l'Opérateur : c'est elle ou lui qui répond à la question de case.
 *
 * La sonde (`sonder`) revient à l'élève qui vient de répondre à la question de case : elle
 * porte le rôle du geste « répondre », à quatre comme à cinq.
 */
function roleDuGeste(geste, effectif = 5) {
  const g = geste === 'sonder' ? 'repondre' : geste;
  if (g === 'repondre' && Number(effectif) > 0 && Number(effectif) <= 4) {
    return ROLES_TENIR.jeter;
  }
  return ROLES_TENIR[g] || null;
}

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/**
 * « Maintenant, vous pouvez… » (ensemble unifié, M8) : le ou les gestes possibles à cet instant,
 * chacun avec l'appel du rôle. Un conseil : rien n'est bloqué par un rôle, et la liste ne montre
 * que ce que les droits servis par le serveur permettent — jamais un geste fermé.
 *
 * @param {object} p
 * @param {Record<string, boolean>} [p.perms] droits servis (`tenir.permissions`)
 * @param {string|null} [p.phase] phase du tour (`null` = aucun tour ouvert)
 * @param {boolean} [p.aLance] l'équipe a déjà lancé les dés ce tour
 * @param {boolean} [p.auCamp] l'équipe est arrivée au camp
 * @param {number} [p.des] nombre de dés du prochain jet (1 après une case Souffle)
 * @param {boolean} [p.questionDue] une question de case attend l'équipe
 * @param {number|null} [p.fouillesRestantes] fouilles encore possibles ce tour (`null` = inconnu)
 * @param {number} [p.sondesRestantes] sondes encore possibles ce tour (une par bonne réponse à
 *   une question de case ; mêmes droits que la fouille)
 * @param {number} [p.pagesATenir] pages trouvées par l'autre peuple qui attendent un lecteur
 * @param {boolean} [p.sortsOuverts] des sorts sont ouverts (escalier du chapitre 1)
 * @param {boolean} [p.defis] les défis de la Trame sont ouverts pour la partie
 * @param {number} [p.effectif] membres de l'équipe
 * @returns {Array<{ geste: string, role: string|null, texte: string }>}
 */
function maintenantVousPouvez({
  perms = {},
  phase = null,
  aLance = false,
  auCamp = false,
  des = 2,
  questionDue = false,
  fouillesRestantes = null,
  sondesRestantes = 0,
  pagesATenir = 0,
  sortsOuverts = true,
  defis = true,
  effectif = 5,
} = {}) {
  const out = [];
  const dire = (geste, texte) => out.push({ geste, role: roleDuGeste(geste, effectif), texte });
  const enJeu = phase === 'jeu';
  if (enJeu && perms.lancer && !aLance && !auCamp) {
    dire('lancer', Number(des) === 1 ? 'lancer le dé (un seul ce tour-ci)' : 'lancer les dés');
  }
  if (enJeu && perms.repondre && questionDue) dire('repondre', 'la question de la case');
  // La sonde : gagnée par une bonne réponse de case, elle se joue avant la fouille et ne lui
  // prend rien (une équipe sans fouille peut encore sonder).
  const sondes = Math.max(0, Number(sondesRestantes) || 0);
  if (enJeu && perms.fouiller && sondes > 0) dire('sonder', 'sonder le plateau');
  const fouilles = fouillesRestantes == null ? null : Math.max(0, Number(fouillesRestantes) || 0);
  if (enJeu && perms.fouiller && fouilles !== 0) {
    dire('fouiller', fouilles == null ? 'fouiller' : pluriel(fouilles, 'fouille'));
  }
  const pages = Math.max(0, Number(pagesATenir) || 0);
  if (perms.tenir && pages > 0) {
    dire('lire', `${pluriel(pages, 'page')} à lire et à faire tenir`);
  }
  if (enJeu && perms.jeter && sortsOuverts) dire('jeter', 'les sorts');
  // Hors tour : les défis de la Trame, pour toute l'équipe.
  if ((!phase || phase === 'clos') && defis) {
    out.push({ geste: 'trame', role: null, texte: 'les défis de la Trame' });
  }
  return out;
}

module.exports = {
  SORT_MOMENTS,
  momentDeFenetre,
  rangerSortsParMoment,
  ROLES_TENIR,
  ROLES_EN_CONSEIL,
  roleDuGeste,
  maintenantVousPouvez,
};
