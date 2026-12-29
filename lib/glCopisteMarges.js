'use strict';

/**
 * Les marges du copiste — quelles notes sont allumées (chantier « décisions », lot contenu-6).
 *
 * Le copiste a tout écrit avant, pour « la classe qui viendra » ; ses notes au crayon ont pâli
 * avec le carnet. Chaque page de Sélène tenue par la caravane en fait reparaître une, dans
 * l'ordre de l'arc. Le reste des notes d'un monde, et son enveloppe, reparaissent quand le prof
 * ouvre l'enveloppe au camp ; les notes de juin, quand il ouvre le double fond.
 *
 * **C'est un calcul : ce fichier n'écrit rien.** Il lit
 *  - les notes : `gl_lore_feuillets`, `type = 'copiste'`, `statut = 'actif'`, liasses
 *    `copiste-p1` à `copiste-p4`, `copiste-juin`, `copiste-enveloppe` (rang : `ordre_liasse`) ;
 *  - les pages tenues : `gl_game_chasse_pages.tenue_at` (posée quand une page est tenue, jamais
 *    remise à NULL : une note allumée le reste) ;
 *  - les deux gestes du prof : `gl_games.tenir_overrides_json`, clé `copiste`
 *    (`enveloppe_ouverte_at`, `double_fond_ouvert_at`), écrite par `POST /api/gl/copiste/ouvrir`.
 *
 * La caravane est la classe (`gl_games.class_id`) : les notes sont communes à toute la classe.
 * Elles ne donnent rien en jeu (ni gemme, ni Lumière, ni badge).
 */

const path = require('path');

/** Dernier plateau du voyage : c'est sa partie qui porte le double fond. */
const DERNIER_PLATEAU = 4;
const PLATEAUX = Object.freeze([1, 2, 3, 4]);

const LIASSE_JUIN = 'copiste-juin';
const LIASSE_ENVELOPPES = 'copiste-enveloppe';

/** Liasse des notes d'un monde. */
function liasseDuMonde(plateau) {
  return `copiste-p${Number(plateau)}`;
}

/** Les liasses de notes, dans l'ordre de lecture, avec leur titre d'écran. */
const LIASSES = Object.freeze([
  Object.freeze({ liasse: liasseDuMonde(1), plateau: 1, titre: 'Le premier monde' }),
  Object.freeze({ liasse: liasseDuMonde(2), plateau: 2, titre: 'Le deuxième monde' }),
  Object.freeze({ liasse: liasseDuMonde(3), plateau: 3, titre: 'Le troisième monde' }),
  Object.freeze({ liasse: liasseDuMonde(4), plateau: 4, titre: 'Le quatrième monde' }),
  Object.freeze({ liasse: LIASSE_JUIN, plateau: null, titre: 'Sous le double fond' }),
]);

/** Dessin de l'enveloppe de chaque monde (le mot entre guillemets de son titre). */
const DESSINS = Object.freeze({ 1: 'baobab', 2: 'dune', 3: 'feuille', 4: 'flocon' });

function entier(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/**
 * Les deux gestes du prof, lus dans les surcharges d'une partie. Colonne NULL, JSON illisible
 * ou clé absente : rien n'est ouvert.
 * @param {string|object|null} raw `gl_games.tenir_overrides_json`
 * @returns {{ enveloppeOuverte: boolean, doubleFondOuvert: boolean,
 *   enveloppeOuverteAt: string|null, doubleFondOuvertAt: string|null }}
 */
function lireGestesDuProf(raw) {
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = raw === '' ? null : JSON.parse(raw);
    } catch (_) {
      parsed = null;
    }
  }
  const copiste =
    parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed.copiste : null;
  const date = (value) => (typeof value === 'string' && value.trim() ? value : null);
  const enveloppeOuverteAt =
    copiste && typeof copiste === 'object' ? date(copiste.enveloppe_ouverte_at) : null;
  const doubleFondOuvertAt =
    copiste && typeof copiste === 'object' ? date(copiste.double_fond_ouvert_at) : null;
  return {
    enveloppeOuverte: enveloppeOuverteAt != null,
    doubleFondOuvert: doubleFondOuvertAt != null,
    enveloppeOuverteAt,
    doubleFondOuvertAt,
  };
}

/**
 * De deux parties d'un même plateau, laquelle est la plus avancée ? Terminée d'abord ; entre
 * deux parties terminées, celle dont le prof a ouvert le double fond, puis l'enveloppe (un
 * geste du prof ne se défait pas) ; puis le plus de pages tenues ; puis la plus récente.
 * @returns {number} négatif si `a` passe devant `b`
 */
function comparerParties(a, b) {
  const cle = (p) => [
    p.terminee ? 1 : 0,
    p.terminee && p.doubleFondOuvert ? 1 : 0,
    p.terminee && p.enveloppeOuverte ? 1 : 0,
    entier(p.pagesTenues),
    entier(p.gameId),
  ];
  const ka = cle(a);
  const kb = cle(b);
  for (let i = 0; i < ka.length; i += 1) {
    if (ka[i] !== kb[i]) return kb[i] - ka[i];
  }
  return 0;
}

/**
 * La partie de la caravane sur chaque plateau : une seule par plateau, la plus avancée.
 * @param {Array<{ plateau: number, pagesTenues?: number, terminee?: boolean,
 *   enveloppeOuverte?: boolean, doubleFondOuvert?: boolean, gameId?: number }>} parties
 * @returns {Map<number, object>} plateau → partie retenue
 */
function partiesDeLaCaravane(parties) {
  const parPlateau = new Map();
  for (const partie of parties || []) {
    const plateau = Number(partie?.plateau);
    if (!PLATEAUX.includes(plateau)) continue;
    const actuelle = parPlateau.get(plateau);
    if (!actuelle || comparerParties(partie, actuelle) < 0) parPlateau.set(plateau, partie);
  }
  return parPlateau;
}

/** Notes d'une liasse, triées par rang. */
function notesDeLaLiasse(notes, liasse) {
  return (notes || [])
    .filter((n) => String(n.liasse) === liasse)
    .sort((a, b) => Number(a.ordre) - Number(b.ordre) || String(a.code).localeCompare(b.code));
}

/** Code de l'enveloppe du monde `plateau` : la note de rang `plateau` de la liasse des enveloppes. */
function enveloppeDuMonde(notes, plateau) {
  return (
    notesDeLaLiasse(notes, LIASSE_ENVELOPPES).find((n) => Number(n.ordre) === Number(plateau)) ||
    null
  );
}

/**
 * Fonction pure : les codes des notes et des enveloppes allumées.
 *
 *  1. Monde k : les `min(pagesTenues, N)` premières notes de `copiste-pk` (N = notes du monde).
 *  2. Enveloppe k ouverte par le prof : toutes les notes de `copiste-pk`, plus l'enveloppe k.
 *  3. Double fond ouvert (partie du plateau 4) : toute la liasse `copiste-juin`.
 *
 * Rien ne s'ouvre à la clôture d'une partie : seuls les deux gestes du prof comptent.
 *
 * @param {{ notes: Array<{ code: string, liasse: string, ordre: number }>,
 *   parties: Array<{ plateau: number, pagesTenues: number, enveloppeOuverte?: boolean,
 *     doubleFondOuvert?: boolean, terminee?: boolean, gameId?: number }> }} p
 *   `parties` : s'il y en a plusieurs pour un plateau, la plus avancée est retenue.
 * @returns {Set<string>}
 */
function notesAllumees({ notes = [], parties = [] } = {}) {
  const allumees = new Set();
  const caravane = partiesDeLaCaravane(parties);
  for (const plateau of PLATEAUX) {
    const partie = caravane.get(plateau);
    if (!partie) continue;
    const duMonde = notesDeLaLiasse(notes, liasseDuMonde(plateau));
    const combien =
      partie.enveloppeOuverte === true
        ? duMonde.length
        : Math.min(entier(partie.pagesTenues), duMonde.length);
    for (const note of duMonde.slice(0, combien)) allumees.add(String(note.code));
    if (partie.enveloppeOuverte === true) {
      const enveloppe = enveloppeDuMonde(notes, plateau);
      if (enveloppe) allumees.add(String(enveloppe.code));
    }
    if (plateau === DERNIER_PLATEAU && partie.doubleFondOuvert === true) {
      for (const note of notesDeLaLiasse(notes, LIASSE_JUIN)) allumees.add(String(note.code));
    }
  }
  return allumees;
}

let legendesMemo = null;

/** Légendes des enveloppes : elles ne sont pas en base, mais dans `data/gl/copiste/notes.json`. */
function legendesDesEnveloppes() {
  if (legendesMemo) return legendesMemo;
  const legendes = new Map();
  try {
    const fichier = require(path.join(__dirname, '..', 'data', 'gl', 'copiste', 'notes.json'));
    for (const note of fichier.notes || []) {
      if (note.liasse === LIASSE_ENVELOPPES && note.legende) {
        legendes.set(String(note.code), String(note.legende));
      }
    }
  } catch (_) {
    // Fichier absent : une enveloppe se sert sans légende.
  }
  legendesMemo = legendes;
  return legendes;
}

/** Les notes actives du copiste, toutes liasses confondues. */
async function chargerNotes(db) {
  const rows = await db.queryAll(
    `SELECT feuillet_code, liasse, ordre_liasse, titre, texte
       FROM gl_lore_feuillets
      WHERE type = 'copiste' AND statut = 'actif' AND liasse LIKE 'copiste-%'
      ORDER BY liasse ASC, ordre_liasse ASC, feuillet_code ASC`,
  );
  return rows.map((r) => ({
    code: String(r.feuillet_code),
    liasse: String(r.liasse),
    ordre: Number(r.ordre_liasse) || 0,
    titre: r.titre == null ? '' : String(r.titre),
    texte: r.texte == null ? '' : String(r.texte),
  }));
}

/** Les parties de la classe sur un plateau de 1 à 4, hors brouillons, avec leurs pages tenues. */
async function chargerParties(db, classId) {
  const rows = await db.queryAll(
    `SELECT g.id, g.status, g.tenir_overrides_json, c.plateau_number,
            (SELECT COUNT(*) FROM gl_game_chasse_pages p
              WHERE p.game_id = g.id AND p.tenue_at IS NOT NULL) AS pages_tenues
       FROM gl_games g
       INNER JOIN gl_chapters c ON c.id = g.chapter_id
      WHERE g.class_id = ? AND g.status <> 'draft' AND c.plateau_number BETWEEN 1 AND ?
      ORDER BY g.id ASC`,
    [classId, DERNIER_PLATEAU],
  );
  return rows.map((r) => ({
    gameId: Number(r.id),
    plateau: Number(r.plateau_number),
    terminee: String(r.status) === 'ended',
    pagesTenues: Number(r.pages_tenues) || 0,
    ...lireGestesDuProf(r.tenir_overrides_json),
  }));
}

/**
 * Les marges du copiste d'une classe : toutes les notes, avec ce qui est allumé. Lecture seule.
 * Le résultat porte **tous** les textes : c'est `presenterMarges` qui retire ce qu'un élève ne
 * doit pas recevoir.
 *
 * @param {{ queryAll: Function }} db
 * @param {{ classId: number }} p
 * @returns {Promise<{ classId: number,
 *   parties: Array<{ plateau, gameId, pagesTenues, terminee, enveloppeOuverte, doubleFondOuvert }>,
 *   compteurs: { pagesSelene: number, notesAllumees: number, notesTotal: number },
 *   liasses: Array<{ liasse, titre, plateau, notes: Array<{ code, titre, texte, allumee }> }>,
 *   enveloppes: Array<{ code, plateau, dessin, titre, legende, texte, ouverte }> }>}
 */
async function chargerMargesDuCopiste(db, { classId }) {
  const id = entier(classId);
  const notes = await chargerNotes(db);
  const toutes = id ? await chargerParties(db, id) : [];
  const caravane = partiesDeLaCaravane(toutes);
  const parties = PLATEAUX.filter((plateau) => caravane.has(plateau)).map((plateau) => {
    const p = caravane.get(plateau);
    return {
      plateau,
      gameId: p.gameId,
      pagesTenues: p.pagesTenues,
      terminee: p.terminee,
      enveloppeOuverte: p.enveloppeOuverte,
      doubleFondOuvert: plateau === DERNIER_PLATEAU && p.doubleFondOuvert,
    };
  });
  const allumees = notesAllumees({ notes, parties });
  const legendes = legendesDesEnveloppes();

  const liasses = LIASSES.map(({ liasse, titre, plateau }) => ({
    liasse,
    titre,
    plateau,
    notes: notesDeLaLiasse(notes, liasse).map((n) => ({
      code: n.code,
      titre: n.titre,
      texte: n.texte,
      allumee: allumees.has(n.code),
    })),
  }));
  const enveloppes = notesDeLaLiasse(notes, LIASSE_ENVELOPPES)
    .filter((n) => PLATEAUX.includes(n.ordre))
    .map((n) => ({
      code: n.code,
      plateau: n.ordre,
      dessin: DESSINS[n.ordre] || null,
      titre: n.titre,
      legende: legendes.get(n.code) || null,
      texte: n.texte,
      ouverte: allumees.has(n.code),
    }));
  const notesDesLiasses = liasses.flatMap((l) => l.notes);
  return {
    classId: id,
    parties,
    compteurs: {
      // Les pages tenues par la caravane : la partie retenue de chaque monde.
      pagesSelene: parties.reduce((somme, p) => somme + p.pagesTenues, 0),
      // Les enveloppes ne comptent pas : 33 notes des mondes et 8 de juin.
      notesAllumees: notesDesLiasses.filter((n) => n.allumee).length,
      notesTotal: notesDesLiasses.length,
    },
    liasses,
    enveloppes,
  };
}

/**
 * Ce qu'un lecteur reçoit. Élève : une note éteinte n'a ni titre ni texte, une enveloppe fermée
 * n'a ni titre, ni légende, ni texte, une liasse sans note allumée n'a pas de titre (le serveur
 * ne les envoie pas). Staff : tout, pour préparer la lecture, avec `allumee` / `ouverte`.
 * @param {object} marges résultat de `chargerMargesDuCopiste`
 * @param {{ staff?: boolean }} [lecteur]
 */
function presenterMarges(marges, { staff = false } = {}) {
  const note = (n) =>
    n.allumee || staff
      ? { code: n.code, titre: n.titre, texte: n.texte, allumee: n.allumee }
      : { code: n.code, allumee: false };
  const enveloppe = (e) =>
    e.ouverte || staff
      ? {
          code: e.code,
          plateau: e.plateau,
          dessin: e.dessin,
          titre: e.titre,
          legende: e.legende,
          texte: e.texte,
          ouverte: e.ouverte,
        }
      : { code: e.code, plateau: e.plateau, ouverte: false };
  return {
    compteurs: { ...marges.compteurs },
    // Le titre d'une liasse dont rien n'est allumé ne part pas chez un élève : « Sous le double
    // fond » dirait le secret de la boîte avant juin.
    liasses: marges.liasses.map((l) => ({
      liasse: l.liasse,
      titre: staff || l.notes.some((n) => n.allumee) ? l.titre : null,
      notes: l.notes.map(note),
    })),
    enveloppes: marges.enveloppes.map(enveloppe),
  };
}

module.exports = {
  DERNIER_PLATEAU,
  DESSINS,
  LIASSES,
  LIASSE_ENVELOPPES,
  LIASSE_JUIN,
  chargerMargesDuCopiste,
  chargerParties,
  comparerParties,
  lireGestesDuProf,
  notesAllumees,
  partiesDeLaCaravane,
  presenterMarges,
};
