'use strict';

/**
 * Récits de chapitre réservés à la lecture du prof (lot contenu-3 du chantier G&L « décisions »).
 *
 * L'épilogue `toundra-arctique` (« Épilogue — Le bout du monde ») se lit en classe par le prof,
 * en juin. Son `story_markdown` n'est jamais servi à un lecteur qui n'est pas du staff G&L
 * (compte d'élève `gl_player`, invité ou tablette d'équipe `gl_guest`) : chapitre, état de
 * partie, carte « chapitre » du journal d'un élève. Son texte ne change pas.
 */

// Garde-fou : chute sans bataille et renversement spatial jamais révélés aux élèves.
const CHAPITRES_RECIT_PROF_SEUL = Object.freeze(['toundra-arctique']);

/** Vrai si le récit de ce chapitre (par son slug) est réservé au prof. */
function isRecitProfSeul(slug) {
  return CHAPITRES_RECIT_PROF_SEUL.includes(
    String(slug ?? '')
      .trim()
      .toLowerCase(),
  );
}

/** Lecteur élève (compte d'élève ou invité / tablette d'équipe) : jamais le récit réservé. */
function isEleveGlUserType(userType) {
  return userType === 'gl_player' || userType === 'gl_guest';
}

module.exports = {
  CHAPITRES_RECIT_PROF_SEUL,
  isRecitProfSeul,
  isEleveGlUserType,
};
