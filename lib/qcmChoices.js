'use strict';

const crypto = require('crypto');
const { signJwtToken, verifyJwtToken } = require('./auth/jwtPipeline');
const { JWT_SECRET } = require('../middleware/requireTeacher');

const PRESENTATION_TTL = '15m';
const CHOICE_LETTERS = ['A', 'B', 'C', 'D', 'E'];

/**
 * Le jeton de présentation est **signé, pas chiffré** : son contenu est lisible par
 * quiconque le reçoit (un `atob()` dans la console du navigateur suffit). Il ne peut donc
 * pas porter `correctChoiceId` — l'élève lirait la bonne réponse avant de répondre.
 *
 * Ce qu'il porte à la place : un `nonce` tiré au hasard et l'**empreinte HMAC-SHA256** de
 * la bonne réponse, calculée avec `JWT_SECRET`. À la réponse, le serveur recalcule
 * l'empreinte pour le choix soumis : elle ne coïncide que si c'est le bon. Sans le secret,
 * l'empreinte n'est ni inversible ni reproductible ; le `nonce` empêche en plus de
 * rapprocher deux présentations de la même question.
 */
function answerFingerprint({ jwtKind, questionCode, nonce, choiceId }) {
  return crypto
    .createHmac('sha256', String(JWT_SECRET))
    .update(`${jwtKind}|${questionCode}|${nonce}|${Number(choiceId)}`)
    .digest('hex');
}

/** Comparaison à temps constant de deux empreintes hexadécimales de même longueur. */
function fingerprintsMatch(a, b) {
  const left = Buffer.from(String(a || ''), 'utf8');
  const right = Buffer.from(String(b || ''), 'utf8');
  if (left.length !== right.length || left.length === 0) return false;
  return crypto.timingSafeEqual(left, right);
}

/**
 * Erreur « métier » d'un jeton ou d'une réponse (400) : son message est destiné au client.
 * Le drapeau `expose` distingue ces erreurs d'une panne interne (pilote SQL, système), dont
 * le message ne doit jamais sortir (audit sécurité 2026-09-30, AP2).
 */
function presentationError(message) {
  const err = new Error(message);
  err.statusCode = 400;
  err.expose = true;
  return err;
}

function fisherYates(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildCanonicalChoices(questionRow) {
  return CHOICE_LETTERS.map((letter) => ({
    letter,
    text: String(questionRow[`choix_${letter.toLowerCase()}`] || '').trim(),
  })).filter((choice) => choice.text.length > 0);
}

/**
 * Contexte ressource grave dans le jeton (lot 2 de docs/AUDIT_VALIDATION_QUIZ_2026-09.md) :
 * une question presentee « pour la fiche X » ne peut plus etre repondue hors de ce contexte,
 * et la reponse lit le contexte DANS le jeton, jamais dans le corps (que le client controle).
 * Absent pour une presentation libre (Quiz d'entrainement).
 */
function normalizeResourceClaim(resource) {
  if (!resource) return null;
  const type = String(resource.resourceType ?? resource.type ?? '').trim();
  const ref = String(resource.resourceRef ?? resource.ref ?? '').trim();
  if (!type || !ref) return null;
  return { type, ref };
}

/**
 * Contexte de PARTIE gravé dans le jeton (audit sécurité 2026-09-30, GL2) : seule la
 * présentation d'un repère d'une partie (`POST /games/:id/markers/:markerId/present-question`)
 * l'émet. La route de réponse de partie exige ce claim et lit partie, équipe et repère DANS
 * le jeton — jamais dans le corps. Un jeton de QCM libre (`/qcm/questions/:code/present`) ne
 * le porte pas et ne rapporte donc aucun point de partie.
 */
function normalizeGameClaim(game) {
  if (!game) return null;
  const gameId = Number(game.gameId ?? game.id);
  const teamId = Number(game.teamId);
  const markerId = Number(game.markerId);
  if (!Number.isInteger(gameId) || gameId <= 0) return null;
  if (!Number.isInteger(teamId) || teamId <= 0) return null;
  const zoneKey = game.zoneKey != null ? String(game.zoneKey).trim() : '';
  // Jeu classique (audit G&L du 01/12, P5) : arrivée de l'équipe sur le repère (id du `move`)
  // à laquelle la présentation est liée. Facultatif : absent hors G&L et pour une présentation
  // à distance par le MJ.
  const arrivalId = Number(game.arrivalId);
  // « Tenir à deux », coup de main (`DEC-192`) : la ligne `coup_de_main` pour laquelle la question
  // est reposée à l'équipe qui aide (`teamId` est alors la sienne).
  const coupDeMain = Number(game.coupDeMain);
  return {
    gameId,
    teamId,
    markerId: Number.isInteger(markerId) && markerId > 0 ? markerId : null,
    ...(Number.isInteger(arrivalId) && arrivalId > 0 ? { arrivalId } : {}),
    // « Tenir à deux » : question de chasse (zone) ou de lecture (`lecture: true`).
    ...(zoneKey ? { zoneKey, lecture: game.lecture === true } : {}),
    ...(Number.isInteger(coupDeMain) && coupDeMain > 0 ? { coupDeMain } : {}),
  };
}

/**
 * Compte auquel la présentation est réservée (audit ForetMap du 19/11/2026, P1) : gravé dans
 * le jeton d'une présentation « avec contexte », pour qu'un autre compte — ou personne — ne
 * puisse y répondre. Absent ailleurs.
 */
function normalizeUserClaim(userId) {
  if (userId == null) return null;
  const uid = String(userId).trim();
  return uid || null;
}

/**
 * Revendications supplémentaires d'un produit : `extraClaims({ jti, questionCode })` renvoie
 * un objet simple. Toute autre forme est ignorée (aucune revendication ajoutée).
 */
function readExtraClaims(extraClaims, ctx) {
  if (typeof extraClaims !== 'function') return {};
  const claims = extraClaims(ctx);
  if (!claims || typeof claims !== 'object' || Array.isArray(claims)) return {};
  return Object.fromEntries(Object.entries(claims).filter(([, value]) => value !== undefined));
}

function presentQuestion(questionRow, glossaryTerms = [], options = {}) {
  const jwtKind = String(options?.jwtKind || 'gl_qcm_present').trim() || 'gl_qcm_present';
  const resource = normalizeResourceClaim(options?.resource);
  const uid = normalizeUserClaim(options?.userId);
  const game = normalizeGameClaim(options?.game);
  if (!questionRow?.question_code) throw presentationError('question_code requis');
  const canonical = buildCanonicalChoices(questionRow);
  if (canonical.length < 2) throw presentationError('Choix insuffisants pour la question');

  const correctLetter = String(questionRow.reponse_correcte || '')
    .trim()
    .toUpperCase();
  if (!CHOICE_LETTERS.includes(correctLetter)) {
    throw presentationError('reponse_correcte invalide');
  }
  if (!canonical.some((choice) => choice.letter === correctLetter)) {
    throw presentationError('Réponse correcte absente des choix');
  }

  // Coup de main (`DEC-192`) : la question reposée sans la réponse déjà essayée — jamais la bonne.
  const sansLettre = String(options?.sansLettre || '').toUpperCase();
  const montres =
    sansLettre && sansLettre !== correctLetter
      ? canonical.filter((choice) => choice.letter !== sansLettre)
      : canonical;

  const shuffled = fisherYates(montres);
  const correctChoiceId = shuffled.findIndex((choice) => choice.letter === correctLetter);
  if (correctChoiceId < 0) throw presentationError('Impossible de localiser la bonne réponse');

  if (!JWT_SECRET) throw new Error('JWT_SECRET requis pour présenter un QCM');

  const questionCode = String(questionRow.question_code);
  const nonce = crypto.randomBytes(12).toString('hex');
  // Un identifiant fourni par l'appelant (G&L, DEC-128 : la question d'une fouille et sa reprise
  // partagent le même, une seule réponse vaut) ; sinon un identifiant neuf.
  const jtiFourni = options?.jti != null ? String(options.jti).trim() : '';
  const jti = jtiFourni && jtiFourni.length <= 64 ? jtiFourni : crypto.randomUUID();
  const presentationToken = signJwtToken(
    {
      // Revendications propres à un produit (quiz ForetMap : empreinte de version, instant
      // de présentation, origine — migration `quiz_attempt_choice`). Facultatives : sans
      // `options.extraClaims` (G&L), la charge est exactement celle d'avant. Placées en tête
      // pour qu'aucune ne puisse écraser une revendication commune ci-dessous.
      ...readExtraClaims(options?.extraClaims, { jti, questionCode }),
      kind: jwtKind,
      questionCode,
      nonce,
      // Identifiant de cette présentation : consommé à la première réponse en partie,
      // ce qui interdit de rejouer le même jeton pour marquer plusieurs fois
      // (cf. lib/qcmPresentationUse.js).
      jti,
      // Jamais `correctChoiceId` en clair : cf. `answerFingerprint`.
      answerHash: answerFingerprint({ jwtKind, questionCode, nonce, choiceId: correctChoiceId }),
      // Les lettres restent nécessaires côté serveur pour retrouver le feedback du choix
      // sélectionné ; elles ne disent pas laquelle est la bonne.
      choiceLetters: shuffled.map((choice) => choice.letter),
      // Contexte de validation, lu par la route de réponse (jamais le corps de la requête).
      ...(resource ? { resource } : {}),
      // Compte de la présentation (P1, audit du 19/11/2026).
      ...(uid ? { uid } : {}),
      // Contexte de partie (GL2) : partie, équipe et repère de la présentation.
      ...(game ? { game } : {}),
    },
    JWT_SECRET,
    { expiresIn: PRESENTATION_TTL },
  );

  return {
    presentationToken,
    questionCode: questionRow.question_code,
    // Le client sait ainsi pour quelle fiche la présentation vaut (affichage, pas décision).
    resource: resource || null,
    question: questionRow.question,
    choices: shuffled.map((choice, id) => ({ id, text: choice.text })),
    glossaryTerms: Array.isArray(glossaryTerms) ? glossaryTerms : [],
    photoUrl: questionRow.photo_url || null,
    photoCredit: questionRow.photo_credit || null,
    photoLicence: questionRow.photo_licence || null,
    photoLegende: questionRow.photo_legende || null,
    wikipediaUrl: questionRow.wikipedia_url || null,
  };
}

function verifyPresentationAnswer(presentationToken, questionCode, choiceId, options = {}) {
  const jwtKind = String(options?.jwtKind || 'gl_qcm_present').trim() || 'gl_qcm_present';
  if (!JWT_SECRET) throw new Error('JWT_SECRET requis');
  const code = String(questionCode || '').trim();
  if (!code) throw presentationError('question_code requis');

  let claims;
  try {
    claims = verifyJwtToken(String(presentationToken || ''), JWT_SECRET);
  } catch (_) {
    throw presentationError('Token de présentation invalide ou expiré');
  }

  if (claims?.kind !== jwtKind) throw presentationError('Token de présentation invalide');
  if (String(claims.questionCode) !== code) {
    throw presentationError('Question incompatible avec le token');
  }
  const jti = String(claims.jti || '').trim();
  if (!jti) throw presentationError('Token de présentation invalide (jti manquant)');
  if (!claims.answerHash || !claims.nonce) {
    // Jeton émis par une version antérieure (bonne réponse en clair) : refusé plutôt
    // qu'accepté par compatibilité. La question doit être rechargée.
    throw presentationError('Token de présentation invalide');
  }

  const selectedId = Number(choiceId);
  if (!Number.isInteger(selectedId) || selectedId < 0) {
    throw presentationError('choiceId invalide');
  }

  const correct = fingerprintsMatch(
    claims.answerHash,
    answerFingerprint({ jwtKind, questionCode: code, nonce: claims.nonce, choiceId: selectedId }),
  );
  const choiceLetters = Array.isArray(claims.choiceLetters) ? claims.choiceLetters : [];
  const selectedLetterRaw = choiceLetters[selectedId];
  const selectedLetter = CHOICE_LETTERS.includes(String(selectedLetterRaw || '').toUpperCase())
    ? String(selectedLetterRaw).toUpperCase()
    : null;

  return {
    correct,
    // La bonne réponse n'est connue du serveur que lorsqu'elle vient d'être trouvée :
    // sur une erreur, il n'y a rien à révéler (et les routes ne l'exposaient déjà pas).
    correctChoiceId: correct ? selectedId : null,
    selectedChoiceId: selectedId,
    selectedLetter,
    jti,
    // Contexte ressource porté par le jeton (null pour une présentation libre).
    resource: normalizeResourceClaim(claims.resource),
    // Compte de la présentation (P1) : clé présente seulement si le jeton le porte, pour ne
    // pas changer la forme figée de la vérification G&L (qcm-shared-payload-snapshot).
    ...(normalizeUserClaim(claims.uid) ? { userId: normalizeUserClaim(claims.uid) } : {}),
    // Contexte de partie porté par le jeton (null hors présentation de repère, GL2).
    game: normalizeGameClaim(claims.game),
    // Revendications brutes, sur demande seulement (`options.includeClaims`, quiz ForetMap) :
    // la forme figée de la vérification G&L ne change pas.
    ...(options?.includeClaims === true ? { claims: { ...claims } } : {}),
  };
}

const DEFAULT_FEEDBACK_CORRECT = 'Bonne réponse !';
const DEFAULT_FEEDBACK_INCORRECT = 'Ce n’est pas la bonne réponse.';

function resolveQcmAnswerFeedback(questionRow, { correct, selectedLetter }) {
  if (!questionRow) {
    return correct ? DEFAULT_FEEDBACK_CORRECT : DEFAULT_FEEDBACK_INCORRECT;
  }
  if (correct) {
    const text = String(questionRow.feedback_correct || '').trim();
    return text || DEFAULT_FEEDBACK_CORRECT;
  }
  if (selectedLetter) {
    const key = `feedback_${selectedLetter.toLowerCase()}`;
    const text = String(questionRow[key] || '').trim();
    if (text) return text;
  }
  return DEFAULT_FEEDBACK_INCORRECT;
}

/**
 * Lecture d'un jeton de présentation GL SANS le consommer (sortilège du voyageur « Loupe »,
 * `lib/glVoyageur.js`) : code de la question et ordre des lettres présentées. Ne révèle rien
 * de plus que ce que le jeton porte déjà (lisible par le client) ; la bonne lettre est relue
 * en base par l'appelant, jamais renvoyée.
 */
function readPresentationLayout(presentationToken, options = {}) {
  const jwtKind = String(options?.jwtKind || 'gl_qcm_present').trim() || 'gl_qcm_present';
  if (!JWT_SECRET) throw new Error('JWT_SECRET requis');
  let claims;
  try {
    claims = verifyJwtToken(String(presentationToken || ''), JWT_SECRET);
  } catch (_) {
    throw presentationError('Token de présentation invalide ou expiré');
  }
  if (claims?.kind !== jwtKind) throw presentationError('Token de présentation invalide');
  const questionCode = String(claims.questionCode || '').trim();
  const choiceLetters = Array.isArray(claims.choiceLetters)
    ? claims.choiceLetters.map((l) => String(l || '').toUpperCase())
    : [];
  if (!questionCode || choiceLetters.length === 0) {
    throw presentationError('Token de présentation invalide');
  }
  return { questionCode, choiceLetters };
}

module.exports = {
  PRESENTATION_TTL,
  CHOICE_LETTERS,
  normalizeResourceClaim,
  normalizeGameClaim,
  presentationError,
  answerFingerprint,
  DEFAULT_FEEDBACK_CORRECT,
  DEFAULT_FEEDBACK_INCORRECT,
  fisherYates,
  buildCanonicalChoices,
  presentQuestion,
  verifyPresentationAnswer,
  readPresentationLayout,
  resolveQcmAnswerFeedback,
};
